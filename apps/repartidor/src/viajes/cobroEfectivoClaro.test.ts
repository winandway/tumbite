import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cierreConEfectivoNoPagado,
  cierreConRespuesta,
  empezarCierre,
  hayQueCobrarEfectivo,
  salidaTrasEfectivo,
} from './cierreViaje';
import { TEXTOS_VIAJE } from './textos';

// C-COBRO-EFECTIVO-CLARO (31 dic 2026, caso C-12 de Valencia): un conductor leyó «Viaje terminado», la
// palomita y el monto en verde como dinero que Divoox ya le había pagado, y no le cobró al pasajero.
const base = {
  terminado: true,
  conPasajero: true,
  paraOtro: false,
  enRevision: false,
  metodo: 'efectivo',
  monto: 350,
  sinImporte: false,
  dividido: false,
  sinSenal: false,
};

describe('C-COBRO-EFECTIVO-CLARO: cuándo se le dice «cóbrale ahora» y se pregunta si le pagaron', () => {
  it('en efectivo con algo que cobrar, siempre', () => {
    expect(hayQueCobrarEfectivo(base)).toBe(true);
  });
  it.each([
    ['el pasajero no se presentó', { terminado: false }],
    ['pago móvil (ya se confirma aparte)', { metodo: 'pago_movil' }],
    ['tarjeta', { metodo: 'tarjeta' }],
    ['el regalo o el saldo lo cubrió todo', { monto: 0 }],
    ['monto sin confirmar', { sinImporte: true }],
    ['pago dividido (el efectivo ya se confirmó en el viaje)', { dividido: true }],
    ['cerrado sin conexión', { sinSenal: true }],
    ['envío, carga o motocarga: paga quien envía, al recoger', { conPasajero: false }],
    ['viaje para otra persona: paga quien lo pidió, antes de subir', { paraOtro: true }],
    ['el monto está en revisión', { enRevision: true }],
  ])('no pregunta: %s', (_n, cambio) => {
    expect(hayQueCobrarEfectivo({ ...base, ...cambio })).toBe(false);
  });
});

describe('C-COBRO-EFECTIVO-CLARO: nadie queda atrapado en la pregunta', () => {
  it('«Ya me pagó» sale siempre, aunque falle el internet o el servidor', () => {
    for (const fallo of [false, true]) expect(salidaTrasEfectivo(true, fallo)).toBe('salir');
  });
  it('«No me pagó» anotado enseña el aviso; si no se pudo anotar, lo dice y deja salir', () => {
    expect(salidaTrasEfectivo(false, false)).toBe('anotado');
    expect(salidaTrasEfectivo(false, true)).toBe('fallo');
  });
});

describe('C-COBRO-EFECTIVO-CLARO: lo que lee el conductor', () => {
  it('dice que le cobre ahora y que se lo pagan en la mano, en los dos idiomas', () => {
    expect(TEXTOS_VIAJE.es.activo.cobraAhora).toBe('Cóbrale al pasajero ahora');
    expect(TEXTOS_VIAJE.es.activo.cobraAhoraAyuda).toMatch(/en la mano/);
    expect(TEXTOS_VIAJE.es.activo.cobraAhoraAyuda).toMatch(/Divoox no te lo abona/);
    expect(TEXTOS_VIAJE.en.activo.cobraAhora).toMatch(/now/);
    expect(TEXTOS_VIAJE.en.activo.cobraAhoraAyuda).toMatch(/Divoox doesn’t add it/);
  });
  it('la palomita de «terminado» no sale mientras falte cobrar', () => {
    const f = readFileSync(join(import.meta.dirname, 'ViajeActivo.tsx'), 'utf8');
    expect(f).toMatch(/cierre\.final === 'terminado' && !pideEfectivo \?/);
    expect(f).toContain('testID="viaje-efectivo-si"');
    expect(f).toContain('testID="viaje-efectivo-no"');
  });
});

describe('C-COBRO-EFECTIVO-CLARO: nada tapa la pantalla de cobro', () => {
  it('el aviso de los documentos espera a que se cierre el viaje', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    const desde = inicio.indexOf('hayQueMostrarAvisoIa(papeles.v) &&\n');
    const condicion = inicio.slice(desde, inicio.indexOf('return (', desde));
    expect(condicion).toContain('!viajeActivo &&');
    expect(condicion).toContain('!cierreAbierto &&');
  });
});

describe('C-COBRO-EFECTIVO-CLARO: lo contestado no se vuelve a preguntar', () => {
  it('«No me pagó» queda en el cierre aunque cambie de pestaña y vuelva', () => {
    const c = cierreConRespuesta(empezarCierre({ id: 'v1' }, 'terminado'), {});
    expect(c.efectivoNoPagado).toBeUndefined();
    expect(cierreConEfectivoNoPagado(c, 'v1')?.efectivoNoPagado).toBe(true);
    // El cierre de otro viaje no se toca.
    expect(cierreConEfectivoNoPagado(c, 'otro')).toBe(c);
    expect(cierreConEfectivoNoPagado(null, 'v1')).toBeNull();
  });
});

describe('C-COBRO-EFECTIVO-CLARO: la pantalla usa la regla con los datos de ese viaje', () => {
  const pantalla = readFileSync(join(import.meta.dirname, 'ViajeActivo.tsx'), 'utf8');
  const desde = pantalla.indexOf('const cobrarAhora = hayQueCobrarEfectivo({');
  const llamada = pantalla.slice(desde, pantalla.indexOf('});', desde));
  it.each(['conPasajero: !esEnvio,', 'paraOtro: tercero !== null,', 'enRevision,'])(
    'le pasa «%s»',
    (dato) => {
      expect(llamada).toContain(dato);
    },
  );
  it('al volver a la pantalla recuerda que ya dijo «No me pagó»', () => {
    expect(pantalla).toMatch(
      /cierre\?\.efectivoNoPagado && cierre\.viaje\.id === viaje\.id \? 'anotado' : null/,
    );
  });
});

import { describe, it, expect } from 'vitest';
import {
  esCobroDevuelto,
  sinImporteConfirmado,
  empezarCierre,
  cierreConRespuesta,
} from './cierreViaje';

describe('C-CIERRE-SIN-PROMESA', () => {
  const c = empezarCierre({ id: 'a' }, 'terminado');
  it.each(['COBRO_VIAJE_RECHAZADO', 'SALDO_VIAJE_RECHAZADO', 'COBRO_VIAJE_EN_REVISION'])(
    'solo terminar con 409 y código conocido %s',
    (codigo) => {
      const e = { estado: 409, datos: { codigo } };
      for (const estado of [400, 403, 409, 410, 422])
        expect(esCobroDevuelto('terminar', { ...e, estado })).toBe(true);
      expect(esCobroDevuelto('iniciar', e)).toBe(false);
      expect(esCobroDevuelto('terminar', { ...e, estado: 503 })).toBe(false);
      expect(
        esCobroDevuelto('terminar', { estado: 409, datos: { codigo: 'PIN_PARA_INICIAR' } }),
      ).toBe(false);
    },
  );
  it('suprime el monto anterior solo en el viaje que termina', () => {
    expect(sinImporteConfirmado(c, 'a')).toBe(true);
    expect(sinImporteConfirmado(c, 'b')).toBe(false);
    expect(sinImporteConfirmado(null, 'a')).toBe(false);
    expect(sinImporteConfirmado(empezarCierre({ id: 'a' }, 'no_show'), 'a')).toBe(false);
  });
  it.each([
    null,
    {},
    { sinSenal: true },
    { totalFinal: 0, cobrarEnMano: 0 },
    { saldoEnRevision: true, cobrarEnMano: 0 },
  ])('respuesta sin monto confirmado %j', (r) => {
    expect(sinImporteConfirmado(cierreConRespuesta(c, r), 'a')).toBe(true);
  });
  it.each([
    { totalFinal: 800, cobrarEnMano: 300, saldoDivoox: 500 },
    { cobrarEnMano: 300 },
    { totalFinal: 800, cobrarEnMano: 0, saldoDivoox: 800 },
  ])('conserva el cierre confirmado %j', (r) => {
    expect(sinImporteConfirmado(cierreConRespuesta(c, r), 'a')).toBe(false);
  });
});

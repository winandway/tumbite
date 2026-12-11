// C-VERIFICADOR-SERVICIOS: el verificador de publicación conoce exactamente los servicios que el
// código declara. El 10 dic 2026 su lista a mano no tenía «carga» y el «despues» salía en rojo.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: guion de producción en JavaScript, sin tipos.
import { serviciosConocidos } from '../../../scripts/produccion/serviciosConocidos.mjs';
import { SERVICIOS_EN_PRUEBA, SERVICIOS_IMPLEMENTADOS } from './esquema';

describe('C-VERIFICADOR-SERVICIOS', () => {
  it('el verificador acepta todo servicio que el código declara, Carga incluida', () => {
    const delCodigo = [
      ...new Set([...SERVICIOS_IMPLEMENTADOS.keys(), ...SERVICIOS_EN_PRUEBA.keys()]),
    ].sort();
    expect(serviciosConocidos()).toEqual(delCodigo);
    expect(serviciosConocidos()).toContain('carga');
  });
});

import { describe, expect, it } from 'vitest';
import '../pruebas/ayuda';
import { faltaSinEnviar } from './kycBandeja';

/**
 * C-CONSENTIMIENTO-CON-LA-CARA (30 nov 2026, Gerencia por Richard: «a casi todos les sale "Falta aceptar
 * el consentimiento"», VE-PUE-000001 y VE-PUE-000005). El consentimiento se acepta en Driver JUNTO con
 * la foto de la cara («Acepto y continúo» en ese paso): a quien todavía no subió nada se le listaba
 * como una falta aparte que no puede hacer. Solo se nombra si ya tomó la cara y no lo aceptó.
 */
const fila = (cambios: Record<string, unknown>) =>
  ({
    rol: 'repartidor',
    pais: 'VE',
    cfg_pais: null,
    con_doc_frente: 0,
    con_doc_reverso: 0,
    con_selfie: 0,
    con_consentimiento: 0,
    con_local: 0,
    ...cambios,
  }) as unknown as Parameters<typeof faltaSinEnviar>[0];

describe('C-CONSENTIMIENTO-CON-LA-CARA', () => {
  it('sin nada subido no se nombra el consentimiento aparte', () => {
    expect(faltaSinEnviar(fila({}))).not.toContain('consentimiento');
  });
  it('con la cara tomada y sin aceptarlo, sí', () => {
    expect(faltaSinEnviar(fila({ con_doc_frente: 1, con_selfie: 1 }))).toContain('consentimiento');
  });
  it('aceptado, nunca', () => {
    expect(
      faltaSinEnviar(fila({ con_doc_frente: 1, con_selfie: 1, con_consentimiento: 1 })),
    ).not.toContain('consentimiento');
  });
});

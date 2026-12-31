import { describe, expect, it } from 'vitest';
import { PORCENTAJES_GERENTE_FABRICA } from '@tumbite/compartido';
import { DOCS } from './guias';
import { INDICE_MANUAL_GERENTE, PORTADA_MANUAL_GERENTE } from './manualGerente';

/**
 * C-GUIA-GERENTE (6 dic 2026, orden de Richard por Gerencia) — todos los países. El manual del Gerente
 * de Zona en Docs: una portada con su índice en los dos idiomas, cada parte existe y tiene capturas
 * reales, y lo que dice de su comisión es lo que de verdad calcula el código.
 */
describe('C-GUIA-GERENTE · manual del Gerente de Zona', () => {
  const buscar = (idioma: 'es' | 'en', ref: string) => {
    const [sid, gid] = ref.split('/');
    return DOCS[idioma].find((s) => s.id === sid)?.guias.find((g) => g.id === gid);
  };

  it('la portada existe en los dos idiomas, en «business», con el índice de las veintiuna partes (C-COMERCIOS-DEL-GERENTE, C-GERENTE-OPERACIONES, C-GERENTE-DOS-ZONAS, C-PALANCAS-GERENTE y C-RECARGA-PAGO-MOVIL)', () => {
    for (const idioma of ['es', 'en'] as const) {
      const portada = buscar(idioma, `business/${PORTADA_MANUAL_GERENTE}`);
      expect(portada, idioma).toBeDefined();
      expect(portada?.indice).toEqual(INDICE_MANUAL_GERENTE);
      expect(portada?.indice).toHaveLength(22);
    }
  });

  it('C-RETIRO-PAGO-MOVIL: la guía de pagar retiros por pago móvil va en el índice, junto a pagar en efectivo', () => {
    const efectivo = INDICE_MANUAL_GERENTE.indexOf('business/zone-manager-pay-cash-outs');
    expect(efectivo).toBeGreaterThanOrEqual(0);
    expect(INDICE_MANUAL_GERENTE[efectivo + 1]).toBe('business/zone-manager-withdrawals');
    for (const idioma of ['es', 'en'] as const)
      expect(buscar(idioma, 'business/zone-manager-withdrawals'), idioma).toBeDefined();
  });

  it('C-CASOS-HORA-CIUDAD: en la lista de su equipo solo promete los botones que hay', () => {
    for (const idioma of ['es', 'en'] as const) {
      const g = buscar(idioma, 'business/zone-manager-live-team');
      const t = JSON.stringify([g?.resumen, g?.explicacion, g?.pasos, g?.capturas?.[1]]);
      expect(t, idioma).toMatch(/«Llamar»|“Call”/);
      expect(t, idioma).toMatch(/«Compartir la app»|“Share the app”/);
      expect(t, idioma).not.toMatch(
        /«WhatsApp»|“WhatsApp”|WhatsApp y |WhatsApp and |escribirle o|message or call/,
      );
    }
  });

  it('cada parte del índice existe en los dos idiomas y lleva capturas reales', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const ref of INDICE_MANUAL_GERENTE) {
        const g = buscar(idioma, ref);
        expect(g, `${idioma} ${ref}`).toBeDefined();
        expect(g?.capturas?.length, `${idioma} ${ref}`).toBeGreaterThan(0);
      }
  });

  it('la comisión que explica es la que calcula el código (10 % del saldo y 15 % del equipo)', () => {
    const { saldo, equipo } = PORCENTAJES_GERENTE_FABRICA;
    const es = buscar('es', 'business/zone-manager-earnings');
    const en = buscar('en', 'business/zone-manager-earnings');
    expect(es?.resumen).toContain(`el ${saldo} % del saldo que vendes y el ${equipo} %`);
    expect(en?.resumen).toContain(`${saldo}% of the balance you sell and ${equipo}%`);
  });

  it('C-PROMO-SIN-COMISION: las ganancias y el saldo promocional dicen que el saldo promocional no genera comisión', () => {
    for (const ref of [
      'business/zone-manager-earnings',
      'business/zone-manager-promotional-balance',
    ]) {
      expect(JSON.stringify(buscar('es', ref)), ref).toContain(
        'El saldo promocional no genera comisión',
      );
      expect(JSON.stringify(buscar('en', ref)), ref).toContain(
        'Promotional balance does not generate commission',
      );
    }
  });

  it('el manual no promete «gratis» ni pone plazos al acuerdo (modelo del Gerente de Zona)', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const ref of [`business/${PORTADA_MANUAL_GERENTE}`, ...INDICE_MANUAL_GERENTE]) {
        const g = buscar(idioma, ref);
        const texto = JSON.stringify(g);
        expect(texto, ref).not.toMatch(
          /gratis|sin costo|free of charge|is free\b|food free|for free|12 meses|12 months|se te retira/i,
        );
      }
  });
});

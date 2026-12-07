import { describe, expect, it } from 'vitest';
import {
  bloquesContrato,
  datosContratoNuevo,
  montoContrato,
  prohibidasEnContrato,
  textoContratoZona,
  type DatosContratoZona,
} from './contratoZona';
import { PORCENTAJES_GERENTE_FABRICA } from './gerenteZona';

/**
 * C-CONTRATO-FIRMA (6 dic 2026): la plantilla del contrato de Gerente de Zona. Sigue el modelo de un
 * Gerente de Zona (MODELO-GERENTE-DE-ZONA): acuerdo de fundador sin vencimiento ni despido, ganancias
 * iguales a las del acuerdo en vivo y ninguna palabra prohibida, en español y en inglés.
 */
const DATOS: DatosContratoZona = {
  ...datosContratoNuevo(new Date('2026-12-06T12:00:00Z')),
  gerenteNombre: 'Gerente Ejemplo',
  ciudad: 'Ciudad Ejemplo',
  estado: 'Estado Ejemplo',
  pais: 'País Ejemplo',
  aporteSemanal: 100_000,
  aporteTotal: 500_000,
  regalo: 500,
  regaloClientes: 200,
  regaloMotos: 500,
  regaloAutos: 500,
};

describe('C-CONTRATO-FIRMA: plantilla del contrato de Gerente de Zona', () => {
  for (const idioma of ['es', 'en'] as const) {
    const texto = textoContratoZona({ ...DATOS, idioma });

    it(`${idioma}: sin palabras prohibidas (startup, beta, piloto, Agente, marcas de IA)`, () => {
      expect(prohibidasEnContrato(texto)).toEqual([]);
    });

    it(`${idioma}: lleva los datos editables, no valores fijos`, () => {
      expect(texto).toContain('Gerente Ejemplo');
      expect(texto).toContain('Ciudad Ejemplo');
      expect(texto).toContain(idioma === 'es' ? '1.000 USD' : '1,000 USD');
      expect(texto).toContain(idioma === 'es' ? '5.000 USD' : '5,000 USD');
      expect(texto).toContain('5 USD');
      expect(texto).toContain('200');
      const otro = textoContratoZona({ ...DATOS, idioma, aporteSemanal: 75_000 });
      expect(otro).toContain(idioma === 'es' ? '750 USD' : '750 USD');
    });

    it(`${idioma}: ganancias del acuerdo de fundador en vivo, sin vencimiento ni despido`, () => {
      expect(texto).toContain(`${PORCENTAJES_GERENTE_FABRICA.saldo}`);
      expect(texto).toContain(`${PORCENTAJES_GERENTE_FABRICA.equipo}`);
      expect(texto).not.toMatch(/12 meses|12 months|se te retira|pasa a otro Gerente|son de Divoox/i);
      expect(texto).toMatch(idioma === 'es' ? /no tiene fecha de vencimiento/ : /has no end date/);
      expect(texto).toMatch(idioma === 'es' ? /según los datos que Divoox comparta por escrito/ : /shares in writing/);
    });

    it(`${idioma}: orden de Richard (6 dic): merchandising aparte, reporte de operación, licencia de marca y empresa designada`, () => {
      const es = idioma === 'es';
      // Partes: el Gerente y/o la empresa que designe, con su nombre y RIF en las firmas.
      expect(texto).toMatch(es ? /Gerente Ejemplo y\/o la empresa que él designe/ : /Gerente Ejemplo and\/or the company he or she designates/);
      expect(texto).toContain('RIF');
      // Cláusula 2: el merchandising lo paga el Gerente y no pasa por Divoox.
      expect(texto).toMatch(es ? /no pasa por Divoox ni Divoox rinde cuentas/ : /does not go through Divoox, nor does Divoox account for it/);
      expect(texto).toMatch(es ? /gastos de operación de la campaña/ : /operating expenses/);
      // Cláusula 7: el reporte no habla de merchandising y sí de los gastos de operación.
      const c7 = texto.split(es ? '## 7.' : '## 7.')[1]?.split('## 8.')[0] ?? '';
      expect(c7).not.toMatch(/merchandis/i);
      expect(c7).toMatch(es ? /servidores, bases de datos, mantenimiento de las apps/ : /servers, databases, app maintenance/);
      // Cláusula 9: licencia de uso en todo el estado, no la propiedad, mientras sea Gerente.
      const c9 = texto.split('## 9.')[1]?.split('## 10.')[0] ?? '';
      expect(c9).toMatch(es ? /cede .*el derecho de uso/ : /grants .*the right to use/);
      expect(c9).toMatch(es ? /en todo el estado Estado Ejemplo, incluida toda la ciudad de Ciudad Ejemplo/ : /throughout the state of Estado Ejemplo, including the entire city of Ciudad Ejemplo/);
      expect(c9).toMatch(es ? /licencia de uso: la propiedad de la marca sigue siendo de Windoce LLC/ : /license to use: ownership of the brand remains with Windoce LLC/);
      expect(c9).toMatch(es ? /cajas de moto; rotulado y ploteo de motos, carros y camionetas/ : /motorcycle delivery boxes/);
      expect(c9).toMatch(es ? /logos oficiales/ : /official logos/);
      expect(c9).toMatch(es ? /termina únicamente cuando deje de ser Gerente de Zona/ : /ends only when he or she stops being the Zone Manager/);
    });

    it(`${idioma}: título y doce cláusulas para pintar`, () => {
      const b = bloquesContrato(texto);
      expect(b[0]?.tipo).toBe('titulo');
      expect(b.filter((x) => x.tipo === 'clausula')).toHaveLength(12);
    });
  }

  it('detecta las palabras prohibidas', () => {
    expect(prohibidasEnContrato('El Agente de la startup en beta')).toEqual(['startup', 'beta', 'agente']);
    expect(prohibidasEnContrato('Plan piloto con Gemini')).toEqual(['piloto', 'marca de IA']);
    expect(prohibidasEnContrato('Gerente de Zona y su equipo')).toEqual([]);
  });

  it('montos con su formato por idioma', () => {
    expect(montoContrato(100_000, 'USD', 'es')).toBe('1.000 USD');
    expect(montoContrato(100_000, 'USD', 'en')).toBe('1,000 USD');
    expect(montoContrato(1_050, 'USD', 'es')).toBe('10,50 USD');
  });
});

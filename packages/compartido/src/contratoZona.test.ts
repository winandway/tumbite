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
      expect(texto).not.toMatch(
        /12 meses|12 months|se te retira|pasa a otro Gerente|son de Divoox/i,
      );
      expect(texto).toMatch(idioma === 'es' ? /no tiene fecha de vencimiento/ : /has no end date/);
      expect(texto).toMatch(
        idioma === 'es' ? /según los datos que Divoox comparta por escrito/ : /shares in writing/,
      );
    });

    it(`${idioma}: orden de Richard (6 dic): merchandising aparte, reporte de operación, licencia de marca y empresa designada`, () => {
      const es = idioma === 'es';
      // Partes: el Gerente y/o la empresa que designe, con su nombre y RIF en las firmas.
      expect(texto).toMatch(
        es
          ? /Gerente Ejemplo y\/o la empresa que él designe/
          : /Gerente Ejemplo and\/or the company he or she designates/,
      );
      expect(texto).toContain('RIF');
      // Cláusula 2: el merchandising lo paga el Gerente y no pasa por Divoox.
      expect(texto).toMatch(
        es
          ? /no pasa por Divoox ni Divoox rinde cuentas/
          : /does not go through Divoox, nor does Divoox account for it/,
      );
      expect(texto).toMatch(es ? /gastos de operación de la campaña/ : /operating expenses/);
      // Cláusula 7: el reporte no habla de merchandising y sí de los gastos de operación.
      const c7 = texto.split(es ? '## 7.' : '## 7.')[1]?.split('## 8.')[0] ?? '';
      expect(c7).not.toMatch(/merchandis/i);
      expect(c7).toMatch(
        es
          ? /servidores, bases de datos, mantenimiento de las apps/
          : /servers, databases, app maintenance/,
      );
      // Cláusula 9: licencia de uso en todo el estado, no la propiedad, mientras sea Gerente.
      const c9 = texto.split('## 9.')[1]?.split('## 10.')[0] ?? '';
      expect(c9).toMatch(es ? /cede .*el derecho de uso/ : /grants .*the right to use/);
      expect(c9).toMatch(
        es
          ? /en todo el estado Estado Ejemplo mientras sea Gerente de Zona/
          : /throughout the state of Estado Ejemplo for as long as he or she is the Zone Manager/,
      );
      expect(c9).toMatch(
        es
          ? /licencia de uso: la marca sigue siendo de Windoce LLC/
          : /license to use: the brand remains the property of Windoce LLC/,
      );
      expect(c9).toMatch(
        es
          ? /cajas de moto, ploteo de vehículos, avisos y anuncios/
          : /motorcycle delivery boxes, vehicle wraps, signs and ads/,
      );
      // Corta (segunda orden del 6 dic): un solo párrafo, sin guías, logos ni plazos de retiro.
      expect(c9.trim().split('\n\n')).toHaveLength(2);
      expect(c9).not.toMatch(/logos|guías|guidelines|plazo|period/i);
      const c10 = texto.split('## 10.')[1]?.split('## 11.')[0] ?? '';
      expect(c10.trim().split('\n\n')[1]?.split(/\.\s/)).toHaveLength(2);
    });

    it(`${idioma}: la cláusula 5 explica cuánto gana el Gerente con ejemplos en tabla (cuentas comprobadas)`, () => {
      const es = idioma === 'es';
      const t = textoContratoZona({
        ...DATOS,
        idioma,
        ciudad: 'Valencia',
        pctComision: 10,
        ciudadGrande: true,
        ejemplos: [
          {
            nombre: 'Ciudad grande',
            motos: 1000,
            recargaMoto: 1500,
            autos: 500,
            recargaAuto: 2000,
            carreras: 20,
          },
          {
            nombre: 'Arranque',
            motos: 300,
            recargaMoto: 1000,
            autos: 100,
            recargaAuto: 1000,
            carreras: 12,
          },
        ],
      });
      const c5 = t.split('## 5.')[1]?.split('## 6.')[0] ?? '';
      const m = (es_: string, en: string) => (es ? es_ : en);
      expect(c5).toContain(
        m(
          'Valencia es una ciudad grande y de mucha extensión',
          'Valencia is a large city that covers a wide area',
        ),
      );
      expect(c5).toMatch(
        es
          ? /por cada 100 USD en carreras de su equipo, Divoox gana 10 USD y el Gerente de Zona 1,50 USD/
          : /for every 100 USD in rides by the team, Divoox earns 10 USD and the Zone Manager 1.50 USD/,
      );
      // Ejemplo A: 25.000 al día, 750.000 al mes; el 10 % = 2.500 y 75.000.
      expect(c5).toContain(
        m(
          '| Saldo vendido en la zona | 25.000 USD | 750.000 USD |',
          '| Balance sold in the zone | 25,000 USD | 750,000 USD |',
        ),
      );
      expect(c5).toContain(m('| 2.500 USD | 75.000 USD |', '| 2,500 USD | 75,000 USD |'));
      expect(c5).toContain(m('| 30.000 | 900.000 |', '| 30,000 | 900,000 |'));
      // Ejemplo B: 4.000 al día, 120.000 al mes; el 10 % = 400 y 12.000.
      expect(c5).toContain(
        m(
          '| Saldo vendido en la zona | 4.000 USD | 120.000 USD |',
          '| Balance sold in the zone | 4,000 USD | 120,000 USD |',
        ),
      );
      expect(c5).toContain(m('| 400 USD | 12.000 USD |', '| 400 USD | 12,000 USD |'));
      expect(c5).toContain(m('| 4.800 | 144.000 |', '| 4,800 | 144,000 |'));
      expect(c5).toMatch(
        es
          ? /no son una garantía ni una promesa de ingresos/i
          : /not a guarantee or a promise of income/,
      );
      const tablas = bloquesContrato(t).filter((b) => b.tipo === 'tabla');
      expect(tablas).toHaveLength(2);
      expect(tablas[0]?.tipo === 'tabla' ? tablas[0].filas[0] : []).toHaveLength(3);
      expect(prohibidasEnContrato(t)).toEqual([]);
      // Sin comisión cargada, el 15 % va con su fórmula y sin cifra inventada.
      const sin = textoContratoZona({ ...DATOS, idioma, pctComision: 0 });
      expect(sin).not.toMatch(/por cada 100|for every 100/);
      expect(sin).toMatch(
        es
          ? /el 15 % de la comisión de Divoox en cada carrera/
          : /15% of the Divoox commission on every ride/,
      );
    });

    it(`${idioma}: título y doce cláusulas para pintar`, () => {
      const b = bloquesContrato(texto);
      expect(b[0]?.tipo).toBe('titulo');
      expect(b.filter((x) => x.tipo === 'clausula')).toHaveLength(12);
    });
  }

  it('detecta las palabras prohibidas', () => {
    expect(prohibidasEnContrato('El Agente de la startup en beta')).toEqual([
      'startup',
      'beta',
      'agente',
    ]);
    expect(prohibidasEnContrato('Plan piloto con Gemini')).toEqual(['piloto', 'marca de IA']);
    expect(prohibidasEnContrato('Gerente de Zona y su equipo')).toEqual([]);
  });

  it('montos con su formato por idioma', () => {
    expect(montoContrato(100_000, 'USD', 'es')).toBe('1.000 USD');
    expect(montoContrato(100_000, 'USD', 'en')).toBe('1,000 USD');
    expect(montoContrato(1_050, 'USD', 'es')).toBe('10,50 USD');
  });
});

/**
 * C-CONTRATO-TRASPASO (7 dic 2026, orden de Richard por Gerencia): una zona de dos ciudades en dos
 * estados y derechos de operación sin plazo que el Gerente de Zona puede ceder, traspasar o vender.
 * Sin la casilla, el texto queda exactamente como antes (los contratos ya firmados no cambian).
 */
describe('C-CONTRATO-TRASPASO: dos ciudades y derechos traspasables', () => {
  const DOS: DatosContratoZona = {
    ...DATOS,
    ciudadGrande: true,
    ciudad2: 'Segunda Ejemplo',
    estado2: 'Otro Estado',
    derechosTraspasables: true,
  };

  it('en español nombra las dos ciudades y los dos estados, y el traspaso', () => {
    const t = textoContratoZona({ ...DOS, idioma: 'es' });
    expect(t).toContain(
      'en toda la ciudad de Ciudad Ejemplo, estado Estado Ejemplo, y en toda la ciudad de Segunda Ejemplo, estado Otro Estado, País Ejemplo.',
    );
    expect(t).toContain('Ciudad Ejemplo y Segunda Ejemplo son ciudades grandes');
    expect(t).toContain('## 6. Duración y derechos de operación de la zona');
    expect(t).toContain('pueden cederlos, traspasarlos o venderlos a otra persona o empresa');
    expect(t).toContain('avisarle a Divoox por escrito');
    expect(t).toContain('pase la verificación de identidad de Divoox');
    expect(t).toContain('en todo el territorio de los estados Estado Ejemplo y Otro Estado');
    expect(t).toContain('pasa a quien los reciba por traspaso');
    expect(t).not.toMatch(/cargo|sea Gerente de Zona|mientras tenga la gerencia/i);
    expect(prohibidasEnContrato(t)).toEqual([]);
  });

  it('en inglés dice lo mismo', () => {
    const t = textoContratoZona({ ...DOS, idioma: 'en' });
    expect(t).toContain(
      'for the entire city of Ciudad Ejemplo, in the state of Estado Ejemplo, and the entire city of Segunda Ejemplo, in the state of Otro Estado, País Ejemplo.',
    );
    expect(t).toContain('## 6. Term and zone operating rights');
    expect(t).toContain('may assign, transfer or sell them to another person or company');
    expect(t).toContain('passes to whoever receives them by transfer');
    expect(t).not.toMatch(/step down|is the Zone Manager|handover/i);
    expect(prohibidasEnContrato(t)).toEqual([]);
  });

  it('dos ciudades valen como dos contratos en uno: aporte, regalo, campaña y reporte por ciudad', () => {
    const es = textoContratoZona({ ...DOS, idioma: 'es' });
    expect(es).toContain(
      'Este contrato vale como dos contratos en uno: uno por Ciudad Ejemplo y otro por Segunda Ejemplo, con las mismas condiciones para cada ciudad.',
    );
    expect(es).toContain(
      'aporta 1.000 USD cada semana por Ciudad Ejemplo y 1.000 USD cada semana por Segunda Ejemplo, es decir, 2.000 USD por semana entre las dos ciudades',
    );
    expect(es).toContain(
      '5.000 USD o más por Ciudad Ejemplo y 5.000 USD o más por Segunda Ejemplo, es decir, 10.000 USD o más entre las dos',
    );
    expect(es).toContain(
      'en cada ciudad por separado. En Ciudad Ejemplo, a: a) los primeros 200 clientes que se registren; b) las primeras 500 motos aprobadas; y c) los primeros 500 autos y camionetas aprobados. En Segunda Ejemplo, lo mismo:',
    );
    expect(es).toContain('lleva la publicidad de Ciudad Ejemplo y de Segunda Ejemplo en paralelo');
    expect(es).toContain(
      'reporte del uso del aporte, separado por ciudad (Ciudad Ejemplo y Segunda Ejemplo)',
    );
    const en = textoContratoZona({ ...DOS, idioma: 'en' });
    expect(en).toContain('This agreement works as two agreements in one');
    expect(en).toContain('that is, 2,000 USD a week for the two cities');
    expect(en).toContain('that is, 10,000 USD or more for the two');
    expect(en).toContain('In Segunda Ejemplo, the same:');
    expect(en).toContain('separated by city (Ciudad Ejemplo and Segunda Ejemplo)');
  });

  it('dos ciudades del mismo estado nombran el estado una vez', () => {
    const t = textoContratoZona({ ...DOS, estado2: '', idioma: 'es' });
    expect(t).toContain(
      'en todas las ciudades de Ciudad Ejemplo y Segunda Ejemplo, estado Estado Ejemplo',
    );
    expect(t).toContain('en todo el estado Estado Ejemplo');
  });

  it('sin la casilla ni segunda ciudad el texto no cambia', () => {
    const viejo = { ...DATOS, ciudad2: '', estado2: '', derechosTraspasables: false };
    const sinCampos: DatosContratoZona = { ...DATOS };
    delete sinCampos.ciudad2;
    delete sinCampos.estado2;
    delete sinCampos.derechosTraspasables;
    for (const idioma of ['es', 'en'] as const)
      expect(textoContratoZona({ ...viejo, idioma })).toBe(
        textoContratoZona({ ...sinCampos, idioma }),
      );
    expect(textoContratoZona({ ...viejo, idioma: 'es' })).toContain(
      'Si algún día decide dejar el cargo',
    );
  });
});

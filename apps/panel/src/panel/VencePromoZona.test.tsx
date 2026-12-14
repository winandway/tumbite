import { describe, expect, it } from 'vitest';
import { diaLocal, horaLocalAUtc, reglaDelFormulario, textoDespuesDelFin } from './VencePromoZona';

/** C-PROMO-VENCE-ZONA: el panel pasa los días de la ciudad a la hora UTC que guarda el servidor. */
describe('C-PROMO-VENCE-ZONA: las fechas de la regla', () => {
  it('el 15 de diciembre en Venezuela vence a las 03:59:59 UTC del 16', () => {
    expect(horaLocalAUtc('2026-12-15', '23:59:59', 'America/Caracas')).toBe('2026-12-16 03:59:59');
    expect(horaLocalAUtc('2026-12-12', '00:00:00', 'America/Caracas')).toBe('2026-12-12 04:00:00');
    expect(diaLocal('2026-12-16 03:59:59', 'America/Caracas')).toBe('2026-12-15');
  });

  const fin = {
    es: { titulo: 'Promoción de lanzamiento terminada', cuerpo: 'Gracias.' },
    en: { titulo: 'Launch promotion ended', cuerpo: 'Thanks.' },
  };

  it('la regla de lanzamiento de Guayana sale igual que la de fábrica del servidor (sin aviso)', () => {
    const r = reglaDelFormulario({
      id: 'guayana-lanzamiento-12dic2026',
      nombre: 'Lanzamiento de Guayana',
      zona: 'VE-BOL-GUAYANA',
      zonaHoraria: 'America/Caracas',
      avisoDia: '',
      venceDia: '2026-12-12',
      origenes: ['bienvenida'],
      reglasTexto: 'bienvenida:VE-BOL-GUAYANA',
      avisar: false,
      fin,
      conductores: false,
      activa: true,
    });
    expect(r.venceEn).toBe('2026-12-13 03:59:59');
    expect(r.avisoDesde).toBe(r.venceEn);
    expect(r.avisosCelular).toEqual([]);
    expect(r.reglas).toEqual(['bienvenida:VE-BOL-GUAYANA']);
  });

  it('con aviso: cuenta regresiva desde su día y avisos a las 9:00 de la ciudad', () => {
    const r = reglaDelFormulario({
      id: 'otra',
      nombre: 'Otra',
      zona: 'VE-BOL-GUAYANA',
      zonaHoraria: 'America/Caracas',
      avisoDia: '2026-12-12',
      venceDia: '2026-12-15',
      origenes: ['bienvenida'],
      reglasTexto: '',
      avisar: true,
      fin,
      conductores: false,
      activa: true,
    });
    expect(r.avisoDesde).toBe('2026-12-12 04:00:00');
    expect(r.avisosCelular).toEqual(['2026-12-12 13:00:00', '2026-12-15 13:00:00']);
    expect(r.reglas).toEqual([]);
  });
});

/**
 * C-PROMO-FIN-SE-CUMPLE (14 dic 2026, Richard por Gerencia): la regla dice en palabras lo que todavía
 * no alcanzó después del fin y lo que se gastó tarde, por ciudad. Sin nada de eso, no dice nada.
 */
describe('C-PROMO-FIN-SE-CUMPLE · lo de después del fin', () => {
  const dinero = (c: number) => `${(c / 100).toFixed(2)} US$`;
  const nombre = (id: string) => (id === 'VE-BOL-GUAYANA' ? 'Puerto Ordaz y San Félix' : id);
  it('nombra las cuentas, el saldo y lo gastado por ciudad', () => {
    expect(
      textoDespuesDelFin(
        {
          vivosDespuesDelFin: { cuentas: 3, saldo: 1500 },
          gastadoDespuesDelFin: [{ zona: 'VE-BOL-GUAYANA', cuentas: 2, monto: 700 }],
        },
        'es',
        nombre,
        dinero,
      ),
    ).toBe(
      'Después del fin: 3 clientes con 15.00 US$ que se cortan en la próxima pasada · gastado después del fin: Puerto Ordaz y San Félix, 7.00 US$ (2 clientes)',
    );
  });
  it('sin nada pendiente ni gastado tarde, nada', () => {
    expect(
      textoDespuesDelFin(
        { vivosDespuesDelFin: { cuentas: 0, saldo: 0 }, gastadoDespuesDelFin: [] },
        'es',
        nombre,
        dinero,
      ),
    ).toBeNull();
    expect(textoDespuesDelFin({}, 'en', nombre, dinero)).toBeNull();
  });
});

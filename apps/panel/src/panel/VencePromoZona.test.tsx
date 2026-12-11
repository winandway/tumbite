import { describe, expect, it } from 'vitest';
import { diaLocal, horaLocalAUtc, reglaDelFormulario } from './VencePromoZona';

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

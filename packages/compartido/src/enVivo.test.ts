import { describe, expect, it } from 'vitest';
import { semaforoZona } from './enVivo';

/** C-EN-VIVO-ZONA: el semáforo de una zona en vivo (oferta contra demanda). */
const base = {
  libres: 4,
  conectados: 5,
  esperando: 0,
  esperaMasLargaS: 0,
  esperaPromedioS: 90,
  sinConductorHora: 0,
};

describe('C-EN-VIVO-ZONA · semáforo', () => {
  it('verde con conductores libres y nadie esperando de más', () => {
    expect(semaforoZona(base).color).toBe('verde');
  });
  it('rojo si hay gente esperando y ningún conductor libre', () => {
    expect(semaforoZona({ ...base, libres: 0, esperando: 1 })).toEqual({
      color: 'rojo',
      motivo: 'sin_libres_con_espera',
    });
  });
  it('rojo con una espera de diez minutos o más, o con tres sin conductor en la hora', () => {
    expect(semaforoZona({ ...base, esperaMasLargaS: 600 }).color).toBe('rojo');
    expect(semaforoZona({ ...base, sinConductorHora: 3 }).color).toBe('rojo');
  });
  it('amarillo con espera de cinco minutos, un pedido sin conductor, nadie conectado o pocos libres', () => {
    expect(semaforoZona({ ...base, esperaPromedioS: 300 }).motivo).toBe('espera_larga');
    expect(semaforoZona({ ...base, sinConductorHora: 1 }).motivo).toBe('alguno_sin_conductor');
    expect(semaforoZona({ ...base, libres: 0, conectados: 0, esperaPromedioS: null }).motivo).toBe(
      'nadie_conectado',
    );
    expect(semaforoZona({ ...base, libres: 2, esperando: 2 }).motivo).toBe('pocos_libres');
  });
});

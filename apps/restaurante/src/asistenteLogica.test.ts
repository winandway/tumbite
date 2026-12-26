import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listaActivacion } from '@tumbite/compartido';
import {
  PASOS_ASISTENTE,
  pasoDeFalta,
  primerPasoPendiente,
  turnosDeHorarioSimple,
} from './asistenteLogica';

// C-ASISTENTE-COMERCIO: el horario del asistente es «estos días, de tal a tal hora».
describe('C-ASISTENTE-COMERCIO: el asistente', () => {
  it('va de los productos a encender, en ese orden', () => {
    expect(PASOS_ASISTENTE).toEqual(['productos', 'portada', 'horario', 'encender']);
  });
  it('arma un turno por día elegido', () => {
    expect(turnosDeHorarioSimple([6, 1, 1], '09:00', '21:30')).toEqual([
      { dia: 1, abre: '09:00', cierra: '21:30' },
      { dia: 6, abre: '09:00', cierra: '21:30' },
    ]);
  });
  it('no deja guardar sin días ni con horas mal escritas', () => {
    expect(turnosDeHorarioSimple([], '09:00', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '9', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '25:00', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '09:00', '09:00')).toBeNull();
  });
});

// C-COMERCIO-LISTA-UNICA (26 dic 2026): una sola lista de lo que falta, arriba, y cada punto se toca.
describe('C-COMERCIO-LISTA-UNICA: lo que falta lleva a su paso', () => {
  const base = {
    telefono: '04125550134',
    lat: 8.3,
    lng: -62.7,
    turnos: 7,
    platosVendibles: 1,
    platosConFoto: 0,
    cobroConectado: true,
    portada: true,
    portadaExigida: true,
    cobroExigido: true,
  };
  it('cada cosa que falta lleva a su paso; lo que no tiene paso propio se resuelve en «Encender»', () => {
    expect(pasoDeFalta('platos')).toBe('productos');
    expect(pasoDeFalta('portada')).toBe('portada');
    expect(pasoDeFalta('foto')).toBe('portada');
    expect(pasoDeFalta('horario')).toBe('horario');
    for (const c of ['cobro', 'telefono', 'direccion', 'punto', 'documento', 'otra'])
      expect(pasoDeFalta(c)).toBe('encender');
  });
  it('el asistente retoma en el primer paso pendiente, no siempre desde los productos', () => {
    expect(primerPasoPendiente(listaActivacion({ ...base, turnos: 0, portada: false }))).toBe(
      'portada',
    );
    expect(primerPasoPendiente(listaActivacion({ ...base, cobroConectado: false }))).toBe(
      'encender',
    );
    expect(primerPasoPendiente(listaActivacion({ ...base, platosVendibles: 0 }))).toBe('productos');
    expect(primerPasoPendiente(listaActivacion(base))).toBe('encender');
    expect(primerPasoPendiente(null)).toBe('encender');
  });

  const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  it('el inicio muestra lo que falta DENTRO de la tarjeta del asistente (arriba) y cada punto se toca', () => {
    const inicio = leer('Inicio.tsx');
    const tarjeta = inicio.slice(
      inicio.indexOf('const tarjetaAsistente ='),
      inicio.indexOf('const columna ='),
    );
    expect(tarjeta).toContain('testID="lista-que-falta"');
    expect(tarjeta).toMatch(/onPress=\{\(\) => abrirAsistente\(pasoDeFalta\(i\.clave\)\)\}/);
    // Sin nada pendiente no sale ni el título.
    expect(tarjeta).toMatch(/\{porHacer\.length \? \(/);
    // Ya no vive al fondo, debajo de los contadores.
    const avisos = inicio.slice(
      inicio.indexOf('const avisosRest ='),
      inicio.indexOf('const porHacer ='),
    );
    expect(avisos).not.toContain('t.activacion');
  });
  it('en «Encender» lo que falta se toca, la cuenta de cobro se carga ahí mismo y nunca sale «te falta» vacío', () => {
    const a = leer('Asistente.tsx');
    expect(a).toMatch(/<FilaFalta key=\{i\.clave\} \{\.\.\.i\} irA=\{irA\} \/>/);
    expect(a).toMatch(
      /\{sinCobro \? \(\s*<View[^>]*>\s*<CuentaCobroRestaurante alGuardar=\{recargar\}/,
    );
    expect(a).toMatch(/\) : r\?\.faltan\.length \? \(/);
    expect(a).toContain('testID="asistente-no-activo"');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AHORA_NO_TIMBRE_MS,
  type EstadoServidor,
  esFinal,
  motivoLegible,
  resultadoListo,
  resumenFallo,
  segundosQueFaltan,
  tarjetaVisible,
  textosTimbre,
} from './timbreBienvenidaLogica';

const estado = (o: Partial<EstadoServidor> = {}): EstadoServidor => ({
  puede: true,
  motivoNo: null,
  verificado: null,
  mostrarTarjeta: true,
  segundosCuenta: 20,
  intento: null,
  ...o,
});

describe('C-TIMBRE-BIENVENIDA (Driver): la tarjeta', () => {
  const base = { estado: estado(), conectado: true, ocupado: false, ahoraNoEn: null, ahora: 1_000 };
  it('sale con la cuenta aprobada, conectado y sin nada en pantalla', () => {
    expect(tarjetaVisible(base)).toBe(true);
  });
  it('nunca sale desconectado, con una oferta o viaje en pantalla, o si el servidor no la pide', () => {
    expect(tarjetaVisible({ ...base, conectado: false })).toBe(false);
    expect(tarjetaVisible({ ...base, ocupado: true })).toBe(false);
    expect(tarjetaVisible({ ...base, estado: estado({ mostrarTarjeta: false }) })).toBe(false);
    expect(tarjetaVisible({ ...base, estado: null })).toBe(false);
  });
  it('«Ahora no» la calla unas horas y después vuelve', () => {
    const ahoraNoEn = String(1_000);
    expect(tarjetaVisible({ ...base, ahoraNoEn, ahora: 1_000 + AHORA_NO_TIMBRE_MS - 1 })).toBe(
      false,
    );
    expect(tarjetaVisible({ ...base, ahoraNoEn, ahora: 1_000 + AHORA_NO_TIMBRE_MS })).toBe(true);
  });
});

describe('C-TIMBRE-BIENVENIDA (Driver): cuenta regresiva y resultado', () => {
  it('cuenta hacia atrás sin pasar de cero', () => {
    expect(segundosQueFaltan(21_000, 1_000)).toBe(20);
    expect(segundosQueFaltan(21_000, 20_001)).toBe(1);
    expect(segundosQueFaltan(21_000, 25_000)).toBe(0);
  });
  it('solo da por terminada la prueba con un resultado', () => {
    expect(esFinal('esperando')).toBe(false);
    expect(esFinal('en_curso')).toBe(false);
    for (const d of [
      'ok',
      'sin_aviso',
      'aviso_fallo',
      'aviso_llego_sin_oferta',
      'vista_sin_aceptar',
      'sin_senal',
    ] as const)
      expect(esFinal(d)).toBe(true);
  });
  it('con la oferta abierta no se adelanta un fallo; con «ok» o con la oferta cerrada sí', () => {
    expect(resultadoListo({ diagnostico: 'sin_aviso', abierta: true })).toBe(false);
    expect(resultadoListo({ diagnostico: 'ok', abierta: true })).toBe(true);
    expect(resultadoListo({ diagnostico: 'sin_aviso', abierta: false })).toBe(true);
    expect(resultadoListo({ diagnostico: 'esperando', abierta: false })).toBe(false);
  });
  it('un fallo dice por qué y qué revisar, en español y en inglés', () => {
    const es = resumenFallo('sin_aviso', ['notificaciones', 'bateria'], 'es');
    expect(es.porque).toMatch(/avisos/);
    expect(es.pasos).toHaveLength(2);
    const en = resumenFallo('aviso_llego_sin_oferta', ['sonido', 'internet'], 'en');
    expect(en.porque).toMatch(/notification/);
    expect(en.pasos[0]).toMatch(/volume/);
  });
  it('los textos hablan de 20 segundos, app abierta y volumen alto, sin inglés en español', () => {
    expect(textosTimbre('es').preparaCuerpo(20)).toBe(
      'Te mandamos una oferta de prueba en 20 segundos. Deja la app abierta y el volumen alto.',
    );
    expect(textosTimbre('en').preparaCuerpo(20)).toMatch(/20 seconds/);
    expect(textosTimbre('es').tarjetaTitulo).toBe('Vamos a probar que te lleguen los viajes');
  });
  it('desconectado, el motivo se dice con su texto', () => {
    expect(motivoLegible('desconectado', 'es', 'x')).toMatch(/Conéctate/);
    expect(motivoLegible('otro', 'es', 'x')).toBe('x');
  });
});

describe('C-TIMBRE-BIENVENIDA (Driver): cableado', () => {
  const src = (r: string) => readFileSync(join(__dirname, '..', r), 'utf8');
  it('el inicio monta la tarjeta y la hoja, y Cuenta tiene la fila para repetir', () => {
    const inicio = src('Inicio.tsx');
    expect(inicio).toContain('useTimbreBienvenida');
    expect(inicio).toContain('<TarjetaTimbreBienvenida');
    expect(inicio).toContain('<HojaTimbreBienvenida');
    expect(src('rediseno/CuentaDriver.tsx')).toContain('cuenta-timbre');
  });
  it('la app declara su capacidad para que el aviso al aprobar hable de la prueba solo a quien la tiene', () => {
    const avisos = readFileSync(
      join(__dirname, '../../../../packages/movil/src/avisos.ts'),
      'utf8',
    );
    expect(avisos).toContain('CAPACIDAD_TIMBRE_BIENVENIDA');
  });
});

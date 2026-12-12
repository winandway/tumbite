import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { apagarRastreoAlSalir, modoRastreoSiSeSabe } from '@tumbite/compartido';
import {
  TEXTOS_DESCONEXION,
  TEXTOS_WEB_SEGUNDO_PLANO,
  avisoWebSegundoPlano,
  desconexionPorMostrar,
} from './desconexionLogica';

const fuente = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8');

/**
 * C-APP-NO-APAGA-EL-RASTREO (12 dic 2026, emergencia de Venezuela) — todos los países. Rojo
 * comprobado: con la regla vieja (estado sin cargar = «apagado») la primera prueba falla.
 */
describe('C-APP-NO-APAGA-EL-RASTREO: Driver no apaga el servicio de ubicación por su cuenta', () => {
  const conectado = { conectado: true };
  it('sin saber todavía qué dice el servidor (app recién abierta o sin señal), el rastreo no se toca', () => {
    expect(modoRastreoSiSeSabe(false, { conectado: false })).toBeNull();
    expect(modoRastreoSiSeSabe(false, conectado)).toBeNull();
  });
  it('con el estado del servidor en la mano, manda el servidor', () => {
    expect(modoRastreoSiSeSabe(true, conectado)).toBe('libre');
    expect(modoRastreoSiSeSabe(true, { conectado: false })).toBe('apagado');
    expect(modoRastreoSiSeSabe(true, { conectado: false, viajeActivo: true })).toBe('activo');
  });
  it('sin sesión se apaga siempre, se sepa o no el estado', () => {
    expect(modoRastreoSiSeSabe(false, { conectado: true, conSesion: false })).toBe('apagado');
  });
  it('al salir de la pantalla solo se apaga si ya no hay sesión', () => {
    expect(apagarRastreoAlSalir(true)).toBe(false);
    expect(apagarRastreoAlSalir(false)).toBe(true);
  });
  it('el inicio usa esas dos piezas y vuelve a armar el servicio al regresar a la app', () => {
    const inicio = fuente('Inicio.tsx');
    expect(inicio).toMatch(/modoRastreoSiSeSabe\(estado !== null,/);
    expect(inicio).toMatch(/apagarRastreoAlSalir\(/);
    // Nunca más «al desmontar, apagado» sin mirar la sesión.
    expect(inicio).not.toMatch(
      /\(\) => \(\) => \{\s*fijarModoRastreo\('apagado'\);\s*void detenerUbicacionFondo\(\);\s*\}/,
    );
    expect(inicio).toMatch(/C-APP-NO-APAGA-EL-RASTREO: al volver a la app/);
  });
});

describe('C-SENAL-NO-DESCONECTA: si el sistema lo desconectó, Driver lo dice grande', () => {
  const d = { motivo: 'sin_senal', en: '2026-12-12T15:00:00Z' } as const;
  it('desconectado por el sistema: se muestra con su motivo', () => {
    expect(
      desconexionPorMostrar({ cargado: true, conectado: false, desconexion: d, descartada: null }),
    ).toEqual(d);
  });
  it('conectado, sin motivo del sistema, sin cargar o ya descartada: nada', () => {
    const base = { cargado: true, conectado: false, desconexion: d, descartada: null };
    expect(desconexionPorMostrar({ ...base, conectado: true })).toBeNull();
    expect(desconexionPorMostrar({ ...base, desconexion: null })).toBeNull();
    expect(desconexionPorMostrar({ ...base, cargado: false })).toBeNull();
    expect(desconexionPorMostrar({ ...base, descartada: d.en })).toBeNull();
  });
  it('los textos dicen el motivo real en los dos idiomas y traen el botón para volver', () => {
    for (const t of [TEXTOS_DESCONEXION.es, TEXTOS_DESCONEXION.en]) {
      expect(t.motivo.sin_senal.length).toBeGreaterThan(40);
      expect(t.motivo.ofertas_sin_respuesta.length).toBeGreaterThan(40);
      expect(t.volver.length).toBeGreaterThan(5);
    }
    expect(TEXTOS_DESCONEXION.es.motivo.sin_senal).toMatch(/2 horas/);
  });
  it('en la web se dice claro que sin la página abierta no hay viajes; en la app no', () => {
    expect(avisoWebSegundoPlano({ plataforma: 'web', conectado: true })).toBe(true);
    expect(avisoWebSegundoPlano({ plataforma: 'web', conectado: false })).toBe(false);
    expect(avisoWebSegundoPlano({ plataforma: 'android', conectado: true })).toBe(false);
    expect(TEXTOS_WEB_SEGUNDO_PLANO.es).toMatch(/pantalla encendida/);
    expect(TEXTOS_WEB_SEGUNDO_PLANO.en).toMatch(/screen is on/);
  });
  it('el inicio pinta el aviso y el botón vuelve a conectar', () => {
    const inicio = fuente('Inicio.tsx');
    expect(inicio).toMatch(/<AvisoDesconectado/);
    expect(fuente('piezas/AvisoDesconectado.tsx')).toMatch(/testID="aviso-desconectado"/);
  });
});

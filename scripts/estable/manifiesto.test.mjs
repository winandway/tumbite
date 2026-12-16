// C-MANIFIESTO-ESTABLE (15 dic 2026, contrapropuesta aceptada por Gerencia): la etiqueta
// divoox-estable-1.0 registra el sistema entero, no solo un commit, y nunca un secreto.
import { describe, expect, it } from 'vitest';
import { filtrarPalancas, validarManifiesto } from './manifiesto.mjs';

const completo = () => ({
  etiqueta: 'divoox-estable-1.0',
  commit: '957fc75adb4de48e3489440c1111226804eb0396',
  servidor: { version: '0.1.0', commit: '957fc75' },
  esquema: { schemaSha256: 'a'.repeat(64), columnasSha256: 'b'.repeat(64), tablas: 300 },
  celdas: 'una sola base (sin celdas)',
  palancas: [{ clave: 'reloj_activo', valor: 'si' }],
  externos: {
    tiendas: {
      cliente: { android: '0.1.88 (88)', ios: '0.1.88 (88)' },
      driver: { android: '0.1.103 (103)', ios: '0.1.103 (103)' },
      merchant: { android: '0.1.40 (40)', ios: '0.1.40 (40)' },
    },
    workers: { 'tumbite-reloj-produccion': 'version-id-1' },
  },
});

describe('C-MANIFIESTO-ESTABLE: palancas sin secretos', () => {
  it('solo pasan los valores de interruptor; lo demás va como «(omitido)»', () => {
    expect(
      filtrarPalancas([
        { clave: 'reloj_activo', valor: 'si' },
        { clave: 'modo_rewards', valor: 'piloto' },
        { clave: 'tasa_bcv', valor: '512.33' },
        { clave: 'mensaje_portada', valor: 'Hola a todos' },
      ]),
    ).toEqual([
      { clave: 'modo_rewards', valor: 'piloto' },
      { clave: 'reloj_activo', valor: 'si' },
      { clave: 'mensaje_portada', valor: '(omitido)' },
      { clave: 'tasa_bcv', valor: '(omitido)' },
    ]);
  });

  it('una clave que suena a secreto ni siquiera se nombra, aunque su valor parezca un interruptor', () => {
    const r = filtrarPalancas([
      { clave: 'stripe_secret_key', valor: 'sk_live_123' },
      { clave: 'token_whatsapp', valor: 'true' },
      { clave: 'llave_ia', valor: 'si' },
      { clave: 'password_panel', valor: '1' },
    ]);
    expect(r).toEqual([]);
  });

  it('un valor que parece una llave nunca sale, aunque la clave suene inocente', () => {
    expect(filtrarPalancas([{ clave: 'modo', valor: 'sk_live_51Habc' }])).toEqual([
      { clave: 'modo', valor: '(omitido)' },
    ]);
  });
});

describe('C-MANIFIESTO-ESTABLE: qué tiene que traer la versión final', () => {
  it('uno completo vale', () => {
    expect(validarManifiesto(completo())).toEqual([]);
  });

  it('sin las versiones de las tres apps en las dos tiendas no vale', () => {
    const m = completo();
    delete m.externos.tiendas.driver.ios;
    expect(validarManifiesto(m).join(' ')).toMatch(/driver.*ios/);
  });

  it('el servidor publicado tiene que ser el mismo commit de la etiqueta', () => {
    const m = completo();
    m.servidor.commit = '8668d6f';
    expect(validarManifiesto(m).join(' ')).toMatch(/servidor/);
  });

  it('sin workers, sin palancas o sin esquema no vale', () => {
    const m = completo();
    m.externos.workers = {};
    m.palancas = [];
    delete m.esquema.schemaSha256;
    const faltan = validarManifiesto(m).join(' ');
    expect(faltan).toMatch(/workers/);
    expect(faltan).toMatch(/palancas/);
    expect(faltan).toMatch(/esquema/);
  });
});

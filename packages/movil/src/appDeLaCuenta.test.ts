import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GOOGLE_PLAY } from '@tumbite/compartido';
import { appDeLaCuenta } from './appDeLaCuenta';

/**
 * C-CUENTA-OTRA-APP (2 dic 2026, Richard por Gerencia) — todos los países. La cuenta de conductor que
 * entra en la app de cliente oye «Esta cuenta es de conductor: entra en Divoox Driver», con su enlace.
 */
describe('C-CUENTA-OTRA-APP', () => {
  it('dice de qué app es cada cuenta, en los dos idiomas, con su enlace', () => {
    expect(appDeLaCuenta('repartidor', 'es')).toEqual({
      mensaje: 'Esta cuenta es de conductor: entra en Divoox Driver.',
      boton: 'Abrir Divoox Driver',
      enlace: GOOGLE_PLAY.driver,
    });
    expect(appDeLaCuenta('repartidor', 'en')?.mensaje).toBe(
      'This is a driver account: sign in with Divoox Driver.',
    );
    expect(appDeLaCuenta('restaurante', 'es')?.enlace).toBe(GOOGLE_PLAY.restaurantes);
    expect(appDeLaCuenta('cliente', 'es')?.enlace).toBe(GOOGLE_PLAY.cliente);
    expect(appDeLaCuenta('admin', 'es')).toBeNull();
  });

  it('la pantalla de entrar lo usa en cada lugar donde la cuenta es de otra app', () => {
    const s = readFileSync(join(__dirname, 'Acceso.tsx'), 'utf8');
    const veces = s.split('appDeLaCuenta(sesion.usuario.rol, idioma)').length - 1;
    const rolesNoPermitidos = s.split('!rolesPermitidos.includes(sesion.usuario.rol)').length - 1;
    expect(veces).toBe(rolesNoPermitidos);
    expect(s).toContain('testID="acceso-otra-app"');
  });
});

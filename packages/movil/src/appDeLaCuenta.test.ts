import { execFileSync } from 'node:child_process';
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
    expect(appDeLaCuenta('repartidor', 'es', 'android')).toEqual({
      mensaje: 'Esta cuenta es de conductor: entra en Divoox Driver.',
      boton: 'Abrir Divoox Driver',
      enlace: GOOGLE_PLAY.driver,
    });
    expect(appDeLaCuenta('repartidor', 'en', 'android')?.mensaje).toBe(
      'This is a driver account: sign in with Divoox Driver.',
    );
    expect(appDeLaCuenta('restaurante', 'es', 'android')?.enlace).toBe(GOOGLE_PLAY.restaurantes);
    expect(appDeLaCuenta('cliente', 'es', 'android')?.enlace).toBe(GOOGLE_PLAY.cliente);
    expect(appDeLaCuenta('admin', 'es', 'android')).toBeNull();
  });

  it('la pantalla de entrar lo usa en cada lugar donde la cuenta es de otra app', () => {
    const s = readFileSync(join(__dirname, 'Acceso.tsx'), 'utf8');
    const veces = s.split('appDeLaCuenta(sesion.usuario.rol, idioma, Platform.OS)').length - 1;
    const rolesNoPermitidos = s.split('!rolesPermitidos.includes(sesion.usuario.rol)').length - 1;
    expect(veces).toBe(rolesNoPermitidos);
    expect(s).toContain('testID="acceso-otra-app"');
  });

  it('C-IOS-SIN-PLAY: en iPhone no hay enlace a Google Play ni botón; el mensaje sí', () => {
    for (const rol of ['repartidor', 'restaurante', 'cliente'] as const)
      for (const idioma of ['es', 'en'] as const) {
        const r = appDeLaCuenta(rol, idioma, 'ios');
        expect(r?.enlace).toBeNull();
        expect(r?.mensaje).toBeTruthy();
      }
    const s = readFileSync(join(__dirname, 'Acceso.tsx'), 'utf8');
    expect(s).toContain('{otraApp?.enlace && mensajeGeneral === otraApp.mensaje ? (');
  });

  it('C-IOS-SIN-PLAY: ninguna pantalla de las apps abre Google Play sin mirar el sistema', () => {
    const raiz = join(__dirname, '..', '..', '..');
    const permitidos: Record<string, string> = {
      'packages/movil/src/appDeLaCuenta.ts': "sistema === 'ios' ? null",
      // Solo para Android en el navegador (C-CAMARA-WEB-NATIVA).
      'apps/repartidor/src/papeles/AsistentePapeles.tsx': "sistemaWeb() === 'android'",
      // C-INSTALADOR-VIEJO: solo en Driver web de Android (mostrarBajarApp mira el navegador).
      'apps/repartidor/src/piezas/BajarApp.tsx': 'mostrarBajarApp({',
    };
    const usos = execFileSync(
      'git',
      [
        'grep',
        '-l',
        'GOOGLE_PLAY',
        '--',
        'apps/cliente/src',
        'apps/repartidor/src',
        'apps/restaurante/src',
        'packages/movil/src',
      ],
      { cwd: raiz, encoding: 'utf8' },
    )
      .split('\n')
      .filter((f) => f && !f.includes('.test.'));
    for (const f of usos) {
      expect(Object.keys(permitidos), f).toContain(f);
      expect(readFileSync(join(raiz, f), 'utf8')).toContain(permitidos[f]);
    }
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-SESION-OTRO-TELEFONO (16 dic 2026, Gerencia: «un conductor que queda fuera de sesión es otra forma
 * de desconexión») — todos los países, las tres apps. Cuando la sesión guardada ya no sirve al abrir
 * la app (p. ej. el conductor entró en otro teléfono con la app cerrada), la pantalla de entrar dice
 * por qué; antes solo se veía «Entrar», sin ninguna explicación. Comprobada en ROJO quitando cada pieza.
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-SESION-OTRO-TELEFONO', () => {
  it('al abrir la app, la sesión rechazada marca «sesión terminada» con su motivo', () => {
    const sesion = leer('sesion.tsx');
    const rama = sesion.slice(sesion.indexOf("r.estado === 'invalida'"));
    const hasta = rama.slice(0, rama.indexOf('} else {'));
    expect(hasta).toContain('setMotivoDeCierre(r.motivo ?? null)');
    expect(hasta).toContain('setSesionTerminada(true)');
    // El 401 durante el uso también guarda el motivo.
    expect(sesion).toMatch(/cierreUnico\(\(tokenUsado: string, motivo\?: MotivoCierre\)/);
  });

  it('la pantalla de entrar muestra el texto según el motivo', () => {
    expect(leer('Acceso.tsx')).toContain('textoSesionTerminada(idioma, motivoCierre)');
  });
});

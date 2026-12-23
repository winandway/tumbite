// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { almacenNavegador, llaveBorrador, useBorrador } from './borrador';
import { CAMPOS_SOLOS_ACCESO } from './borradorAcceso';

/**
 * C-BORRADOR-ACCESO-SIN-AVISO (23 dic 2026, prueba en el emulador de Gerencia) — todos los países, las
 * tres apps. Tras actualizar Driver, «Entrar» decía «Recuperamos lo que estabas escribiendo» con las
 * casillas vacías. Por qué C-BORRADOR-SIN-AVISO-VACIO no lo cubría: esa pieza compara con la base y no
 * puede saber que un valor lo puso la app sola. «Entrar» llena por su cuenta el país del celular (donde
 * está la persona) y el paso del registro; eso, distinto de la base vacía, se guardaba como borrador y
 * al volver salía el aviso. Esos campos solos no hacen un borrador (`noBastan`). Vista en ROJO.
 */
const INICIAL = {
  nombre: '',
  correo: '',
  telefono: '',
  fechaNacimiento: '',
  clave: '',
  sms: false,
  invitacion: '',
  paisTelefono: '',
  pasoRegistro: '',
  lugar: '',
};
const espera = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });

describe('C-BORRADOR-ACCESO-SIN-AVISO', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  const usar = () =>
    renderHook(() =>
      useBorrador({
        formulario: 'app-entrar',
        inicial: INICIAL,
        almacen: almacenNavegador,
        sensibles: ['clave'],
        noBastan: [...CAMPOS_SOLOS_ACCESO],
        esperaMs: 5,
      }),
    );

  it('un borrador viejo con solo el país del celular (puesto por la app) no avisa y se borra', async () => {
    const llave = llaveBorrador('app-entrar');
    localStorage.setItem(llave, JSON.stringify({ ...INICIAL, paisTelefono: 'VE' }));
    const { result } = usar();
    await espera();
    expect(result.current.recuperado).toBe(false);
    expect(localStorage.getItem(llave)).toBeNull();
  });

  it('el país que la app pone sola no se guarda como borrador', async () => {
    const llave = llaveBorrador('app-entrar');
    const { result } = usar();
    await espera();
    act(() => result.current.cambiar('paisTelefono', 'US'));
    await espera();
    expect(localStorage.getItem(llave)).toBeNull();
  });

  it('con un correo escrito sí se recupera (el país vuelve con él)', async () => {
    const llave = llaveBorrador('app-entrar');
    localStorage.setItem(
      llave,
      JSON.stringify({ ...INICIAL, correo: 'ejemplo@correo.test', paisTelefono: 'VE' }),
    );
    const { result } = usar();
    await espera();
    expect(result.current.recuperado).toBe(true);
    expect(result.current.valores.paisTelefono).toBe('VE');
  });

  it('«Entrar» y «Crear cuenta» de las tres apps usan esos campos', () => {
    const acceso = readFileSync(join(__dirname, '../../movil/src/Acceso.tsx'), 'utf8');
    expect(acceso).toMatch(/noBastan: \[\.\.\.CAMPOS_SOLOS_ACCESO\]/);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Usuario } from '@tumbite/compartido';
import {
  LLAVE_TOKEN,
  LLAVE_ULTIMO_CORREO,
  LLAVE_USUARIO,
  borrarSesionGuardada,
  guardarSesion,
  leerSesionGuardada,
  leerUltimoCorreo,
  olvidarUltimoCorreo,
  planDeArranque,
  recordarUltimoCorreo,
  type Guardado,
} from './sesionGuardada';

/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026, Richard: «cada vez que hay una actualización nueva…
 * se tiene que volver a loguear… no guarda la contraseña… siempre hay que tipear todo desde cero»).
 *
 * Actualizar la app (Google Play o App Store) conserva lo guardado en el teléfono: el llavero y el
 * almacén sobreviven (comprobado en el emulador, Driver 0.1.152 → 0.1.153 instalada encima). Lo que
 * sacaba a la persona era el ARRANQUE: la app no abría hasta que el servidor confirmara la sesión, y
 * justo después de una actualización (cientos de teléfonos abren a la vez, la versión mínima sube
 * sola) el servidor tarda o dice «ocupado»: la app mostraba «No pudimos confirmar tu sesión» con
 * «Entrar con otra cuenta» y la persona volvía a escribir todo. Como Uber y DoorDash, la app abre ya
 * con la sesión guardada y la confirma por detrás; solo la cierra un «sesión terminada» del servidor.
 *
 * Estas pruebas simulan la actualización: la versión vieja entra y guarda; la nueva arranca con la
 * MISMA memoria del teléfono y un servidor que no contesta a tiempo.
 */

const ANA: Usuario = {
  id: 'u-ana',
  nombre: 'Ana Pérez',
  correo: 'ana@ejemplo.com',
  rol: 'repartidor',
  idioma: 'es',
};

/** La memoria del teléfono: sobrevive a la actualización (misma instancia antes y después). */
function memoriaDelTelefono(): Guardado & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    leer: async (k) => datos.get(k) ?? null,
    guardar: async (k, v) => {
      datos.set(k, v);
    },
    borrar: async (k) => {
      datos.delete(k);
    },
  };
}

describe('C-SESION-SOBREVIVE-ACTUALIZACION', () => {
  it('después de actualizar, la app abre con la sesión guardada aunque el servidor no conteste', async () => {
    const telefono = memoriaDelTelefono();
    // Versión vieja: la persona entra una vez.
    await guardarSesion(telefono, 'llave-1', ANA);
    // Se instala la versión nueva encima: lo guardado sigue ahí.
    const guardada = await leerSesionGuardada(telefono);
    expect(guardada).toEqual({ token: 'llave-1', usuario: ANA });
    // La versión nueva abre YA, sin pantalla de entrar ni «No pudimos confirmar tu sesión».
    expect(planDeArranque(guardada, ['repartidor'])).toEqual({
      tipo: 'abrir',
      token: 'llave-1',
      usuario: ANA,
    });
  });

  it('una sesión guardada por una versión anterior (sin la persona) se confirma como antes', async () => {
    const telefono = memoriaDelTelefono();
    await telefono.guardar(LLAVE_TOKEN, 'llave-vieja');
    const guardada = await leerSesionGuardada(telefono);
    expect(planDeArranque(guardada, ['repartidor'])).toEqual({
      tipo: 'confirmar',
      token: 'llave-vieja',
    });
  });

  it('sin nada guardado, se pide entrar', async () => {
    const telefono = memoriaDelTelefono();
    expect(planDeArranque(await leerSesionGuardada(telefono), ['cliente'])).toEqual({
      tipo: 'entrar',
    });
  });

  it('la persona guardada de otro papel no abre esta app: se confirma con el servidor', async () => {
    const telefono = memoriaDelTelefono();
    await guardarSesion(telefono, 'llave-2', { ...ANA, rol: 'restaurante' });
    expect(planDeArranque(await leerSesionGuardada(telefono), ['repartidor'])).toEqual({
      tipo: 'confirmar',
      token: 'llave-2',
    });
  });

  it('una persona guardada dañada no rompe el arranque: se confirma con el servidor', async () => {
    const telefono = memoriaDelTelefono();
    await telefono.guardar(LLAVE_TOKEN, 'llave-3');
    await telefono.guardar(LLAVE_USUARIO, '{no es json');
    expect(planDeArranque(await leerSesionGuardada(telefono), ['repartidor'])).toEqual({
      tipo: 'confirmar',
      token: 'llave-3',
    });
    await telefono.guardar(LLAVE_USUARIO, JSON.stringify({ id: 'x', rol: 'pirata' }));
    expect(planDeArranque(await leerSesionGuardada(telefono), ['repartidor']).tipo).toBe(
      'confirmar',
    );
  });

  it('si el llavero falla al leer, no se cae: se pide entrar', async () => {
    const roto: Guardado = {
      leer: async () => {
        throw new Error('llavero dañado');
      },
      guardar: async () => undefined,
      borrar: async () => undefined,
    };
    expect(planDeArranque(await leerSesionGuardada(roto), ['cliente'])).toEqual({ tipo: 'entrar' });
  });

  it('al cerrar la sesión se borran la llave y la persona guardadas', async () => {
    const telefono = memoriaDelTelefono();
    await guardarSesion(telefono, 'llave-4', ANA);
    await borrarSesionGuardada(telefono);
    expect(telefono.datos.has(LLAVE_TOKEN)).toBe(false);
    expect(telefono.datos.has(LLAVE_USUARIO)).toBe(false);
  });

  it('si de verdad hay que entrar otra vez, el correo ya está escrito', async () => {
    const almacen = memoriaDelTelefono();
    await recordarUltimoCorreo(almacen, '  Ana@Ejemplo.com ');
    expect(await leerUltimoCorreo(almacen)).toBe('ana@ejemplo.com');
    // Lo que no es un correo no se guarda (ni pisa el anterior).
    await recordarUltimoCorreo(almacen, 'no-es-correo');
    expect(await leerUltimoCorreo(almacen)).toBe('ana@ejemplo.com');
    // Al borrar la cuenta se olvida.
    await olvidarUltimoCorreo(almacen);
    expect(almacen.datos.has(LLAVE_ULTIMO_CORREO)).toBe(false);
    expect(await leerUltimoCorreo(almacen)).toBe('');
  });

  it('candado: la sesión del celular arranca con el plan, guarda a la persona y recuerda el correo', () => {
    const fuente = readFileSync(new URL('./sesion.tsx', import.meta.url), 'utf8');
    // Arranca con el plan (abre ya con lo guardado) y no con la confirmación que bloquea.
    expect(fuente).toMatch(/planDeArranque\(/);
    expect(fuente).toMatch(/guardarSesion\(llavero/);
    expect(fuente).toMatch(/borrarSesionGuardada\(llavero/);
    expect(fuente).toMatch(/recordarUltimoCorreo\(/);
    // Nadie vuelve a escribir la llave sola: siempre con su persona.
    expect(fuente).not.toMatch(/llavero\.guardar\(LLAVE_TOKEN/);
    const acceso = readFileSync(new URL('./Acceso.tsx', import.meta.url), 'utf8');
    expect(acceso).toMatch(/leerUltimoCorreo\(/);
    // Y al entrar se le avisa al teléfono que ofrezca guardar la clave (Android).
    expect(acceso).toMatch(/ofrecerGuardarClave\(\)/);
  });
});

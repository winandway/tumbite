import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard: «que no vuelva a pasar más») — todos los países;
 * Moto, Carro, Envíos y Camiones. Caso real en Ciudad Guayana: sin internet en la recogida, Driver no
 * dejó meter el código ni iniciar, y con señal obligaba a volver. Driver guarda el paso con la lectura
 * del GPS, deja deslizar, comprueba el código con su huella y lo manda solo al volver la señal.
 */
const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
const fila = readFileSync(join(__dirname, 'pasosSinSenal.ts'), 'utf8');
const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');

describe('C-VIAJE-SIN-SENAL en Driver', () => {
  it('sin conexión el paso se guarda con su lectura y su clave, y la pantalla sigue', () => {
    expect(viaje).toContain(
      'if (sinSenal && esPasoGuardable(nombrePaso) && x instanceof ErrorApi && x.sinConexion)',
    );
    const guarda = viaje.indexOf('const fila = await guardarPaso({');
    expect(guarda).toBeGreaterThan(0);
    const trozo = viaje.slice(guarda, guarda + 500);
    for (const campo of ['clave: llave,', 'hechoEn,', 'lectura,']) expect(trozo).toContain(campo);
    expect(viaje).toContain('sinSenal.alGuardar(fila);');
    // El mismo `llave` va en el intento con conexión: el reintento no repite nada en el servidor.
    expect(viaje).toContain("{ cabeceras: { 'idempotency-key': llave } },");
  });

  it('el código se comprueba sin conexión con su huella, con tope de intentos', () => {
    expect(viaje).toContain(
      'codigoCoincide(escrito.huella, viaje.id, escrito.codigo, escrito.uso) === false',
    );
    expect(viaje).toContain('if (intentosSinSenal >= INTENTOS_CODIGO_SIN_SENAL)');
  });

  it('la pantalla dice que se guardó; un corte de conexión nunca sale como error del conductor', () => {
    expect(viaje).toContain('testID="viaje-sin-senal"');
    expect(viaje).toContain('setAvisoGuardado(textoPasoGuardado(nombrePaso');
    expect(viaje).toContain('x.sinConexion ? ts.sinSenalAhora : x.message');
    expect(viaje).not.toContain('setError(x instanceof ErrorApi ? x.message : String(x))');
  });

  it('la fila vive en el teléfono, sale en orden con la prueba del paso y no se pisa', () => {
    expect(fila).toContain("const LLAVE_FILA = 'divoox.driver.pasosSinSenal.v1';");
    expect(fila).toContain('sinSenal: pruebaDePaso(p, Date.now())');
    expect(fila).toContain("{ cabeceras: { 'idempotency-key': p.clave } }");
    expect(fila).toContain('function enTurno<T>');
  });

  it('el inicio no borra el viaje por un corte de señal y lo pinta con los pasos guardados', () => {
    expect(inicio).toContain('if (x instanceof ErrorApi && x.sinConexion) throw x;');
    expect(inicio).toContain('viajeConPasosGuardados(viajeActivo, sinSenal.fila)');
    expect(inicio).toContain('return falloConsultaViaje(x);');
    expect(inicio).toContain('void guardarViajeLocal(v.operacion);');
    expect(inicio).toContain("ruta.endsWith('/no-se-presento')");
    expect(inicio).toContain('lecturaDelPaso.current = p ? lecturaDe(p) : null;');
  });

  it('C-ESPERA-CON-TOPE: pasada la espera gratis, el conductor puede soltar el viaje que no empieza', () => {
    expect(viaje).toContain('testID="viaje-soltar-esperando"');
    // C-VIAJE-MAPA-COMPLETO (20 dic 2026): soltar pide el motivo y se confirma deslizando.
    expect(viaje).toContain("setSoltando({ base: 'conductor_suelta_esperando', motivo: null })");
    expect(viaje).toContain('const motivo = `${soltando.base}:${soltando.motivo}`;');
    expect(viaje).toContain("void paso('liberar', { motivo });");
  });
});

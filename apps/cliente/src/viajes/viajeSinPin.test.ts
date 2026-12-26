import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosParaOtro } from './paraOtro';

const pantalla = readFileSync(join(__dirname, 'ViajeEnCurso.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');
const cuenta = readFileSync(join(__dirname, '..', 'app', 'account.tsx'), 'utf8');
const cuentaViajes = readFileSync(join(__dirname, '..', 'soloViajes', 'CuentaViajes.tsx'), 'utf8');

describe('C-VIAJE-SIN-PIN en la app del pasajero', () => {
  it('ningún perfil permite volver a activar el PIN', () => {
    for (const perfil of [cuenta, cuentaViajes]) expect(perfil).not.toContain('CodigoDeViaje');
  });
  it('sin código, con el viaje en curso, se puede avisar «No estoy en el vehículo»', () => {
    const tarjeta = pantalla.indexOf('testID="viaje-no-abordo"');
    expect(tarjeta).toBeGreaterThan(0);
    // También recién terminado (el servidor manda `noAbordo` solo mientras se pueda avisar).
    expect(pantalla).toContain("['en_curso', 'terminado'].includes(viaje.estado) &&");
    expect(pantalla).toContain('`/datos/viajes/${viaje.id}/no-estoy-en-el-vehiculo`');
    expect(pantalla).toContain('testID="viaje-no-abordo-listo"');
    // Se confirma antes de mandar el aviso.
    const reportar = pantalla.indexOf('async function reportarNoAbordo');
    expect(pantalla.indexOf('confirmarConSistema', reportar)).toBeGreaterThan(reportar);
  });

  it('los textos existen en español y en inglés', () => {
    expect(textos.match(/noAbordoBoton:/g)).toHaveLength(2);
    expect(textos).toContain("noAbordoBoton: 'No estoy en el vehículo'");
  });

  it('«No estoy en el vehículo» no promete una revisión «de inmediato»: el aviso va al conductor y a la lista del equipo', () => {
    const ayudas = [...textos.matchAll(/noAbordoAyuda: '([^']+)'/g)].map((m) => m[1]);
    expect(ayudas).toHaveLength(2);
    for (const a of ayudas) expect(a).not.toMatch(/de inmediato|right away|immediately/i);
    expect(ayudas.join(' ')).toMatch(/conductor/);
    expect(ayudas.join(' ')).toMatch(/driver/);
  });

  // C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026): el viaje para otra persona también va sin código.
  it('en un viaje para otra persona lo avisa quien pidió: «Mi pasajero no está en el vehículo»', () => {
    const es = textosParaOtro('es');
    const en = textosParaOtro('en');
    expect(es.noAbordoBoton).toBe('Mi pasajero no está en el vehículo');
    expect(en.noAbordoBoton).toBe('My rider is not in the vehicle');
    expect(es.noAbordoConfirmar('Rosa').pregunta).toContain('Rosa');
    expect(en.noAbordoConfirmar('Rose').pregunta).toContain('Rose');
    expect(pantalla).toContain('tercero ? tpo.noAbordoBoton : t.noAbordoBoton');
    expect(pantalla).toContain('tercero ? tpo.noAbordoConfirmar(tercero) : t.noAbordoConfirmar');
  });

  it('al pedir para otra persona ya no se promete un código', () => {
    for (const idioma of ['es', 'en'] as const)
      expect(textosParaOtro(idioma).celularAyuda).not.toMatch(/código|code/i);
  });

  it('C-INICIO-IMPOSIBLE-DE-OLVIDAR: «¿Ya vas en el viaje?», para él y para quien pidió, en los dos idiomas', () => {
    const pieza = readFileSync(join(import.meta.dirname, 'PreguntaVasEnElViaje.tsx'), 'utf8');
    for (const id of [
      'viaje-confirmar-viaje',
      'viaje-confirmar-viaje-si',
      'viaje-confirmar-viaje-no',
    ]) {
      expect(pieza).toContain(`testID="${id}"`);
      // Una sola vez: abajo, entre las tarjetas, nadie la veía.
      expect(pantalla).not.toContain(`testID="${id}"`);
    }
    for (const x of ['tpo.vaEnElViaje(tercero)', 'tpo.vaEnElViajeSi(tercero)', 'tpo.noAbordoBoton'])
      expect(pieza).toContain(`tercero ? ${x}`);
    // Fija arriba: fuera de la lista que se desliza y antes de ella; el mapa grande no la tapa.
    const ride = readFileSync(join(import.meta.dirname, '../app/ride.tsx'), 'utf8');
    const fija = ride.indexOf('<PreguntaVasEnElViaje');
    expect(fija).toBeGreaterThan(ride.indexOf('<Encabezado'));
    expect(fija).toBeLessThan(ride.indexOf('<ScrollView\n'));
    expect(pantalla).toContain('visible={mapaGrande && !viaje.confirmarViaje}');
    // Y al contestar no se vuelve a abrir solo: la pregunta lo cierra, no solo lo esconde.
    expect(pantalla).toContain('if (viaje.confirmarViaje && mapaGrande) setMapaGrande(false);');
    expect(textos).toContain("vasEnElViaje: '¿Ya vas en el viaje?'");
    expect(textos).toContain("vasEnElViaje: 'Are you on the ride?'");
    expect(textos).toContain("vasEnElViajeSi: 'Sí, voy en el viaje'");
    expect(textos).toContain("vasEnElViajeSi: 'Yes, I’m on the ride'");
    const [es, en] = [textosParaOtro('es'), textosParaOtro('en')];
    expect(es.vaEnElViaje('Rosa')).toBe('¿Rosa ya va en el viaje?');
    expect(en.vaEnElViaje('Rose')).toBe('Is Rose on the ride?');
  });
});

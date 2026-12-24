import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
    expect(pantalla).toContain("viaje.estado === 'en_curso' && !tercero && viaje.noAbordo?.puede");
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
});

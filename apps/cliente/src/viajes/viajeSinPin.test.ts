import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): la cuenta nace sin código de viaje. El pasajero
// lo enciende en su perfil (con la advertencia de lo que implica) y, sin código, al empezar el viaje
// puede avisar «No estoy en el vehículo».
const pantalla = readFileSync(join(__dirname, 'ViajeEnCurso.tsx'), 'utf8');
const codigo = readFileSync(join(__dirname, 'CodigoDeViaje.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');
const cuenta = readFileSync(join(__dirname, '..', 'app', 'account.tsx'), 'utf8');
const cuentaViajes = readFileSync(join(__dirname, '..', 'soloViajes', 'CuentaViajes.tsx'), 'utf8');

describe('C-VIAJE-SIN-PIN en la app del pasajero', () => {
  it('el perfil tiene «Código de viaje», apagado hasta que la persona lo enciende', () => {
    expect(cuenta).toContain('<CodigoDeViaje');
    expect(cuentaViajes).toContain('<CodigoDeViaje');
    expect(codigo).toContain('/datos/cuentas/codigo-viaje');
    expect(codigo).toContain('testID="codigo-de-viaje-interruptor"');
    // Encender advierte antes de guardar; apagar no pregunta nada.
    expect(codigo).toContain(
      "if (await confirmarConSistema(q.pregunta, q.si, q.no)) guardar('siempre');",
    );
    expect(codigo).toContain("(['siempre', 'noche'] as const)");
    expect(codigo).toContain('testID={`codigo-de-viaje-${m}`}');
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
    expect(codigo.match(/titulo:/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('«No estoy en el vehículo» no promete una revisión «de inmediato»: el aviso va al conductor y a la lista del equipo', () => {
    const ayudas = [...textos.matchAll(/noAbordoAyuda: '([^']+)'/g)].map((m) => m[1]);
    expect(ayudas).toHaveLength(2);
    for (const a of ayudas) expect(a).not.toMatch(/de inmediato|right away|immediately/i);
    expect(ayudas.join(' ')).toMatch(/conductor/);
    expect(ayudas.join(' ')).toMatch(/driver/);
  });
});
